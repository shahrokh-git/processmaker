rahand.COMPONENT.ParameterGrid = Clazz.extend({

	construct: function(config, data) {
		// Initializa all needed variables	
		var context = this;
		context.data = data;
		context.grid = null;
		context.config = config;
		context.recordType = [];
		
		config.colModel.each(function(value, index) {
			context.recordType.push({name:value.id, type:'string'});
		});
		context.EMPTY_STORE = {items:[], totalCount:0};
	},

	buildToolbar: function() { return null; },
	clearGrid: function() {
		this.grid.store.loadData(this.EMPTY_STORE, false);
	},
	destroy: function(e) {
		this.grid.destroy(e);
	},
	loadByParameters: function(serviceId, methodId) {
		var that = this;
		var store = new Ext.data.Store(
				{
					baseParams: {serviceId : serviceId, methodId: methodId},
					proxy : new Ext.data.HttpProxy({
						url : rahand.CONFIG.WEBSERVICEPARAMS_SERVICE_PATH,
						method : 'GET'
					}),
					reader : new Ext.data.JsonReader({
						root : 'items',
						totalProperty : 'totalCount',
						id: 'name'
					}, that.recordType)
				});
		store.on('load', function(store, records, options){					
			that.clearGrid();
			that.grid.stopEditing();
			records.each(function(value, index) {
				that.onAddRecord(value.json, index);
			});
		});
		store.load();
	},

	build: function() {
		
		this._init();
		var that = this;
		var store = new Ext.data.Store({
			proxy : new Ext.data.MemoryProxy({}),
			reader : new Ext.data.JsonReader({
				root : 'items',
				totalProperty : 'totalCount'
			}, that.recordType)
		});

		var gridOptions = {
			store: store,
			autoHeight: 'auto',
			stripeRows : true,
			clicksToEdit : 1,
			autoScroll : true,
			stateId : "x-editor-complex-grid",
			anchor : "100% 100%",
			enableHdMenu : false, // Disable header menu
			selModel : new Ext.grid.CellSelectionModel(),
			colModel : new Ext.grid.ColumnModel(this.config.colModel)
		};
		var toolbar = that.buildToolbar();
		if (toolbar)
			gridOptions.tbar = toolbar;
			
		var grid = new Ext.grid.EditorGridPanel(gridOptions);
		
		grid.on('beforeedit', that._beforeInputEdit, that, true);

		that.grid = grid;

		store.load();
		
		if (this.data.items) {
			this.data.items.each(function(value, index) {
				that.onAddRecord.apply(that, [value]);
			});
		}
	},
	getGrid: function() {
		return this.grid;
	},
	onAddRecord: function(value) {
		if (!value.value)
			value.value = "";
		if (!value.variable)
			value.variable = "";
		var isComplex = value.type.COMPLEX || value.type.LIST;
		if (value.type)
			value.type = Object.toJSON(value.type);
		if (isComplex && value.value != "")
			value.value = Object.toJSON(value.value);
		var newRec = new this.grid.store.recordType(value);
		this.grid.store.add(newRec);
	},
	buildValue: function() {
		var result = {items:[], totalCount:0}
		this.grid.getStore().data.items.each(function(value, index) {
			if (value.data.type)
				value.data.type = value.data.type.evalJSON();
			var isComplex = value.data.type.COMPLEX || value.data.type.LIST;
			if (isComplex && value.data.value != "")
				value.data.value = value.data.value.evalJSON();
			result.items.push(value.data);
		});
		result.totalCount = result.items.length;
		return result;
	},
	_cloneObject: function(oldObj) {
		var newObj = {};
		for(var propName in oldObj)
			newObj[propName] = oldObj[propName];
		return newObj;
	},
	_init: function() {
		// Initialize editor for (value and variable) columns
		// Parameter name do not need editor cause the variable name should not change.
		var that = this;
		this.config.enableEditorIndexes.each(function(value, index) {
			if (!that.config.colModel[value.index].editor)
				that.config.colModel[value.index].editor = new Ext.form.TextField({ allowBlank : false, width : value.width });
		});
	},
	_isComplex: function(dataType) {
		return (dataType.COMPLEX || dataType.LIST);
	},
	_beforeInputEdit: function(option) {
		// Variable editor is text editor
		// Value editor should be specified based on its type
	
		var col = this.getGrid().colModel.findColumnIndex('value');
		if (option.column == col) {
			var data = this.getGrid().store.getAt(option.row).data;
			var newData = this._cloneObject(data);
			if (typeof(newData.type) == 'string')
				newData.type = newData.type.evalJSON();
			var isComplexEditor = this._isComplex(newData.type);
			
			if (isComplexEditor && newData.value.length > 0)
				newData.value = newData.value.evalJSON();
			
			var ctrl = this._getParameterEditor(newData);
			var that = this;
			if (isComplexEditor) {
				ctrl.on('dialogClosed', function(childDialogData) {
					data.value = childDialogData;
					that.getGrid().store.commitChanges();
				});
			}
			
			var newEditor = new Ext.grid.GridEditor(ctrl);
			this.getGrid().getColumnModel().setEditor(col, newEditor);
			newEditor.setSize(option.grid.getColumnModel().getColumnWidth(col), newEditor.height);
			newEditor.render(this.getGrid());
		}
	},
	_getParameterEditor: function(data) {
		if (data.type.ENUM)
		{
			var storeList = new Array();
			data.type.ENUM.each(function(value, index){
				storeList.push({name:value});
			});
			return new Ext.form.ComboBox({
				typeAhead : true,
				triggerAction : 'all',
				msgTarget : 'name',
				valueField: 'name',
				displayField: 'name',
				mode : 'local',
				store : new Ext.data.JsonStore({data: storeList, fields:['name'] })
			});
		}
		else if (data.type.PRIMITIVE) {
			return new Ext.form.TextField({allowBlank: true, width: 200});
		}
		else if (data.type.LIST) {
			return new Ext.form.ListTriggerField({}, data);
		}
		else if (data.type.COMPLEX) {
			return new Ext.form.ComplexTriggerField({}, data);
		}
	
	}

});

rahand.COMPONENT.ListParameterGrid = rahand.COMPONENT.ParameterGrid.extend({
	
	innerType: null,
	max: null,
	
	construct: function(config, data){

		this.innerType = {};
		this.max = data.type.LIST.max;
		for (var typeName in data.type.LIST) {
			if (typeName != 'max')
				this.innerType[typeName] = data.type.LIST[typeName];
		}
		var dataList = {items:[], totalCount:0};
		if (data.value) {
			data.value.items.each(function(value, index) {
				if (typeof(value.type)=='string')
					value.type = value.type.evalJSON();
				dataList.items.push(value);
			});
			dataList.totalCount = dataList.items.length;
		}
		arguments.callee.$.construct.apply(this, [config, dataList]);
    },
	
	buildToolbar: function() {
		var context = this;
		return new Ext.Toolbar([
		{
			text : ORYX.I18N.PropertyWindow.add,
			icon : '../editor/images/add.png',
			iconCls : "x-dummy",
			handler : function() {
				var index = context.grid.store.getCount();
				if (!context.max || index < context.max) {
					context.grid.stopEditing();
					context.onAddRecord({type:context.innerType});
					context.grid.startEditing(index, 0);
				}
			}.bind(this)
		},
		{
			text : ORYX.I18N.PropertyWindow.rem,
			icon : '../editor/images/delete.png',
			iconCls : "x-dummy",
			handler : function() {
				var ds = context.grid.getStore();
				var selection = context.grid.getSelectionModel().getSelectedCell();
				if (selection == undefined) {
					return;
				}
				context.grid.getSelectionModel().clearSelections();
				context.grid.stopEditing();
				var record = ds.getAt(selection[0]);
				ds.remove(record);
				ds.commitChanges();
			}.bind(this)
		} ]);
	},
});

Ext.form.ParameterTriggerField = function(config, parentRowData){
    Ext.form.ParameterTriggerField.superclass.constructor.call(this, config);
	this.parentRowData = parentRowData;
};
Ext.extend(Ext.form.ParameterTriggerField, Ext.form.TriggerField,  {
	
	dialog: null,
	data: null,
	gridComp: null,
	
	_buildValue: function() {
		var result = { items: [], totalCount : 0 };
		this.gridComp.getGrid().store.data.each(function(value, index) {
			if (value.data.type)
				value.data.type = value.data.type.evalJSON();
			var isComplex = value.data.type.COMPLEX || value.data.type.LIST;
			if (isComplex && value.data.value != "")
				value.data.value = value.data.value.evalJSON();
			if (value.data.value != "" || value.data.variable != "")
				result.items.push(value.data);
		});
		result.totalCount = result.items.length;
		return (result.totalCount > 0 ? Object.toJSON(result) : "");
	},
	
	createDialog: function() {
		var that = this;
		var dialog = new Ext.Window({
			autoCreate : true,
			layout : "anchor",
			title : 'Property Descriptor',
			width : this.config.width,
			modal : true,
			collapsible : false,
			fixedcenter : true,
			shadow : true,
			proxyDrag : true,
			keys : [ {
				key : 27,
				fn : function() {
					that.dialog.hide();
				}.bind(this)
			} ],
			items : [ { title : 'Input Parameters', height: 200, anchor : '100%', autoScroll: true } ],
			bodyStyle : "background-color:#FFFFFF",
			buttons : [ {
				text : ORYX.I18N.PropertyWindow.ok,
				handler : function() {
					that.gridComp.getGrid().stopEditing();
					that.data = that._buildValue();
					that.dialog.hide();
				}.bind(this)
			}, {
				text : ORYX.I18N.PropertyWindow.cancel,
				handler : function() {
					that.data = that._buildValue();
					that.dialog.hide();
				}.bind(this)
			} ]
		});
		
		dialog.on(Ext.apply({}, this.dialogListeners, {
			scope : this
		}));

		this.dialog = dialog;
	},
	
	dialogListeners : {
		show : function() { // retain focus styling
			
			this.onFocus();
			return;
		},
		hide : function() {
			var dl = this.dialogListeners;
			this.dialog.un("show", dl.show, this);
			this.dialog.un("hide", dl.hide, this);
			this.dialog.destroy(true);
			this.gridComp.destroy(true);
			delete this.gridComp;
			delete this.dialog;
			// store data and notify parent about the closed dialog
			// parent has to handel this event and start editing the
			// text field again
			if (!this.data)
				this.data = '';
			this.fireEvent('dialogClosed', this.data);
			Ext.form.WebServiceComplexListField.superclass.setValue.call(this, this.data);
		},

	},
	
	renderDialog: function() {
		this.createDialog();
		this.dialog.items.items[0].insert(0, this.gridComp.getGrid());
		this.dialog.show();
		this.gridComp.getGrid().render();
		this.hide();
	},
	
	onTriggerClick: function() { }
});


Ext.form.ListTriggerField = function(config, parentRowData){
    Ext.form.ListTriggerField.superclass.constructor.call(this, config, parentRowData);
};
Ext.extend(Ext.form.ListTriggerField, Ext.form.ParameterTriggerField,  {

	init: function() {
		// Initialize configuration for (LIST) type
		this.config = {};
		this.config.colModel = [{id : 'variable', header : 'Variable', dataIndex : 'variable', resizable : true, width : 100}, 
								{id : 'value', header : 'Value', dataIndex : 'value', resizable : true, width : 200 }, 
								{id : 'type', dataIndex : 'type', hidden: true} ];
		this.config.width = 322;
		this.config.enableEditorIndexes = [{index:0, width:100},{index:1, width:200}];
		this.readOnly = true;
	},
	onTriggerClick: function() {
		this.init();
		var grid = new rahand.COMPONENT.ListParameterGrid(this.config, this.parentRowData);
		grid.build();
		this.gridComp = grid;
		this.renderDialog();
	}
});

Ext.form.ComplexTriggerField = function(config, parentRowData){
    Ext.form.ComplexTriggerField.superclass.constructor.call(this, config, parentRowData);
};
Ext.extend(Ext.form.ComplexTriggerField, Ext.form.ParameterTriggerField,  {
	
	init: function() {
		// Initialize configuration for "(COMPLEX) type
		this.config = {};
		this.config.colModel = [{id : 'name', header : 'Parameter name', dataIndex : 'name', resizable : true, width : 200},
								{id : 'variable', header : 'Variable', dataIndex : 'variable', resizable : true, width : 100}, 
								{id : 'value', header : 'Value', dataIndex : 'value', resizable : true, width : 200 }, 
								{id : 'type', dataIndex : 'type', hidden: true} ];
		this.config.width = 522;
		this.config.enableEditorIndexes = [{index:1, width:100},{index:2, width:200}];
		this.readOnly = true;
	},
	loadDataStructure: function(serviceId, type, data) {
		var context = this;
		var store = new Ext.data.Store(
		{
			baseParams: {serviceId : serviceId, type: type},
			proxy : new Ext.data.HttpProxy({	
				url : rahand.CONFIG.WEBSERVICEPARAMTYPE_SERVICE_PATH,
				method : 'GET'
			}),
			reader : new Ext.data.JsonReader({
				root : 'items',
				totalProperty : 'totalCount',
				id: 'name'
			}, ['name','type'])
		});
		store.on('load', function(store, records, options){					
			var recData = { items:[], totalCount: records.length };
			records.each(function(value, index){
				recData.items.push(value.data);
				if (data.items) {
					data.items.each(function(dataValue, dataIndex) {
						if (value.data.name == dataValue.name) {
							value.data.variable = dataValue.variable;
							value.data.value = dataValue.value;
						}
					});
				}
			});
			var grid = new rahand.COMPONENT.ParameterGrid(context.config, recData);
			grid.build();
			context.gridComp = grid;
			context.renderDialog();
		});
		store.load();
	},
	
	onTriggerClick: function() {
		this.init();
		var complexType = this.parentRowData.type.COMPLEX;
		this.loadDataStructure(complexType.serviceId, complexType.name, this.parentRowData.value);
	}
	
	
});