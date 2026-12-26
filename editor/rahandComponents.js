rahand = {};
rahand.COMPONENT = {};
rahand.CONFIG = {};
rahand.Plugins = {};

rahand.CONFIG.TYPE_SERVICE = "service";
rahand.CONFIG.BASE_SERVICE_PATH = "../service";
rahand.CONFIG.USER_SERVICE_PATH = rahand.CONFIG.BASE_SERVICE_PATH + '/users';
rahand.CONFIG.GROUP_SERVICE_PATH = rahand.CONFIG.BASE_SERVICE_PATH + '/groups';
rahand.CONFIG.WEBSERVICENAME_SERVICE_PATH = rahand.CONFIG.BASE_SERVICE_PATH + '/externalService';
rahand.CONFIG.WEBSERVICEMETHOD_SERVICE_PATH = rahand.CONFIG.BASE_SERVICE_PATH + '/methodService';
rahand.CONFIG.WEBSERVICEPARAMS_SERVICE_PATH = rahand.CONFIG.BASE_SERVICE_PATH + '/paramService';
rahand.CONFIG.WEBSERVICEPARAMTYPE_SERVICE_PATH = rahand.CONFIG.BASE_SERVICE_PATH + '/paramTypeService';
rahand.CONFIG.RULES_SERVICE_PATH = rahand.CONFIG.BASE_SERVICE_PATH + '/rules';

rahand.CONFIG.USER_COMPONENT_ID = "usertaskassignment";
rahand.CONFIG.WEBSERVICE_COMPONENT_ID = "servicetaskfields";
rahand.CONFIG.BUSINESS_RULE_COMPONENT_ID = "ruletask_rules";
rahand.CONFIG.FORM_PROPERTIES = "formproperties";
rahand.CONFIG.FORM_PROPERTIES_VALUES = "formproperty_values";

rahand.COMPONENT.getrahandEditor = function(context) {
	var cf = null;
	var pair = context.pair;
	switch (pair.id()) {
	case rahand.CONFIG.USER_COMPONENT_ID:
		cf = new Ext.form.UserComplexListField({
			allowBlank : pair.optional()
		}, pair.complexItems(), context.key, context.facade);
		break;
	case rahand.CONFIG.WEBSERVICE_COMPONENT_ID:
		cf = new Ext.form.WebServiceComplexListField({
			allowBlank : pair.optional()
		}, pair.complexItems(), context.key, context.facade);
		break;
	case rahand.CONFIG.BUSINESS_RULE_COMPONENT_ID:
		cf = getRuleCombo.call(this);
		break;
	case rahand.CONFIG.FORM_PROPERTIES:
		cf = new Ext.form.FormPropertyListField({
			allowBlank : pair.optional()
		}, pair.complexItems(), context.key, context.facade);
		break;
	}
	return cf;
};


getRuleCombo = function() {
	var ruleCombo = new Ext.ux.form.SuperBoxSelect({
		autoHeight : true,
		typeAhead : true,
		triggerAction : 'all',
		msgTarget : 'title',
		valueField : 'id',
		displayField : 'title',
		mode : 'local'
	});
	ruleCombo.fieldLabel = 'Rules';
	ruleCombo.store = function() {
		var storeName = 'ruleServiceStore';
		if (!Ext.StoreMgr.containsKey(storeName)) {
			var responseReader = new Ext.data.JsonReader({
				root : 'items',
				totalProperty : 'totalCount',
				id : 'id'
			}, [ 'id', 'title' ]);
			var userStore = new Ext.data.Store({
				autoLoad : true,
				proxy : new Ext.data.HttpProxy({
					url : rahand.CONFIG.RULES_SERVICE_PATH,
					method : 'GET',
				}),
				reader : responseReader
			});
			Ext.StoreMgr.add(storeName, userStore);
		}
		return Ext.StoreMgr.lookup(storeName);
	}();
	ruleCombo.id = "rules";
	return ruleCombo;
};

rahand.Plugins.PropertyWindow = ORYX.Plugins.PropertyWindow.extend({
	construct: function(facade) {
		arguments.callee.$.construct.apply(this, [facade]);
	},
	beforeEdit: function(option) {
		var gridProps = this.dataSource.getAt(option.row).data.gridProperties;
		var serviceTypeValue = this.dataSource.getAt(3).data.value;
		if (gridProps.propId == 'oryx-servicetaskclass' && serviceTypeValue == 'External Service') {
				return false;
		}
		if (gridProps.propId == 'oryx-servicetaskfields' && this.serviceTypeChanged) {
			var currentEditor = gridProps.editor.field;
			var cf;
			if (serviceTypeValue == 'External Service')
				cf = new Ext.form.WebServiceComplexListField({allowBlank: currentEditor.allowBlank}, currentEditor.items, currentEditor.key, currentEditor.facade);
			else
				cf = new Ext.form.ComplexListField({allowBlank: currentEditor.allowBlank}, currentEditor.items, currentEditor.key, currentEditor.facade);
			
			cf.on('dialogClosed', this.dialogClosed, {scope:this, row:option.row, col:1,field:cf});	
			gridProps.editor =  new Ext.Editor(cf);
			this.serviceTypeChanged = false;
		}
		arguments.callee.$.beforeEdit.apply(this, [option]);
	},
	afterEdit: function(option) {
		var key = option.record.data.gridProperties.propId;
		if (key == 'oryx-servicetypefield' && option.value != option.originalValue) {
			if (option.value == 'Service')
				this.editDirectly('oryx-servicetaskclass', '');
			else
				this.editDirectly('oryx-servicetaskclass', 'com.rahand.bpm.externalservice.DynamicServiceTask');
			this.editDirectly('oryx-servicetaskfields', '');
			this.serviceTypeChanged = true;
		}
		arguments.callee.$.afterEdit.apply(this, [option]);
	}
});


/**
 * Editor for complex type
 * 
 * When starting to edit the editor, it creates a new dialog where new
 * attributes can be specified which generates json out of this and put this
 * back to the input field.
 * 
 * This is implemented from Kerstin Pfitzner
 * 
 * @param {Object}
 *            config
 * @param {Object}
 *            items
 * @param {Object}
 *            key
 * @param {Object}
 *            facade
 */

Ext.form.rahandComplexListField = function(config, items, key, facade) {
	Ext.form.rahandComplexListField.superclass.constructor.call(this, config,
			items, key, facade);
};

/**
 * This is a special trigger field used for complex properties. The trigger
 * field opens a dialog that shows a list of properties. The entered values will
 * be stored as trigger field value in the JSON format.
 */
Ext.extend(Ext.form.rahandComplexListField, Ext.form.ComplexListField, {

			// Get the editor control for each cell in a grid.
			getColumnEditor : function(item) {
				var id = item.id();
				var header = item.name();
				var width = item.width();
				var type = item.type();
				var editor = null;

				if (type == ORYX.CONFIG.TYPE_STRING) {
					editor = new Ext.form.TextField({
						allowBlank : item.optional(),
						width : width
					});
				} else if (type == ORYX.CONFIG.TYPE_CHOICE) {
					var items = item.items();
					var select = ORYX.Editor.graft(
							"http://www.w3.org/1999/xhtml", null, [ 'select', {
								style : 'display:none'
							} ]);
					var optionTmpl = new Ext.Template(
							'<option value="{value}">{value}</option>');
					items.each(function(value) {
						optionTmpl.append(select, {
							value : value.value()
						});
					});

					editor = new Ext.form.ComboBox({
						typeAhead : true,
						triggerAction : 'all',
						transform : select,
						lazyRender : true,
						msgTarget : 'title',
						width : width
					});
				} else if (type == ORYX.CONFIG.TYPE_BOOLEAN) {
					editor = new Ext.form.Checkbox({
						width : width
					});
				}

				return {
					id : id,
					header : header,
					dataIndex : id,
					resizable : true,
					editor : editor,
					width : width
				};
			},
			/**
			 * Builds up the column model of the grid. The parent element of the
			 * grid.
			 * 
			 * Sets up the editors for the grid columns depending on the type of
			 * the items.
			 * 
			 * @param {Object}
			 *            parent The
			 */
			buildColumnModel : function(parent) {
				var cols = [];
				for ( var i = 0; i < this.items.length; i++) {
					cols.push(this.getColumnEditor(this.items[i]));
				}
				return new Ext.grid.ColumnModel(cols);
			},

			// Create grid columns
			buildGridColumns : function(items) {
				var dialogWidth = 0;
				var columns = [];
				for ( var i = 0; i < this.items.length; i++) {
					var id = this.items[i].id();
					var width = this.items[i].width();
					var type = this.items[i].type();

					if (type == ORYX.CONFIG.TYPE_CHOICE
							|| type == ORYX.CONFIG.TYPE_COMPLEX) {
						type = ORYX.CONFIG.TYPE_STRING;
					}

					dialogWidth += width;
					columns[i] = {
						name : id,
						type : type
					};
				}
				return {
					cols : columns,
					width : dialogWidth
				};
			},

			
			changeDataAfterLoad: function(dataStore, records) { },
			
			/**
			 * If the trigger was clicked a dialog has to be opened to enter the
			 * values for the complex property.
			 */
			onTriggerClick : function() {
				if (this.disabled) {
					return;
				}

				var gridColumns = this.buildGridColumns(this.items);
				var dialogWidth = gridColumns.width;

				if (dialogWidth > 800) {
					dialogWidth = 800;
				}
				dialogWidth += 22;

				var data = this.data;

				if (data == "") {
					// empty string can not be parsed
					data = "{}";
				}

				var that = this;
				var ds = new Ext.data.Store({
					proxy : new Ext.data.MemoryProxy(eval("(" + data + ")")),
					reader : new Ext.data.JsonReader({
						root : 'items',
						totalProperty : 'totalCount'
					}, gridColumns.cols)
				});
				ds.load({callback: function(records) {
					that.changeDataAfterLoad(this, records);
				}});

				var toolbar = new Ext.Toolbar(
						[
								{
									text : ORYX.I18N.PropertyWindow.add,
									icon : '../editor/images/add.png',
									iconCls : "x-dummy",
									handler : function() {
										var ds = this.grid.getStore();
										var index = 0;
										var selection = this.grid
												.getSelectionModel()
												.getSelectedCell();
										if (selection)
											index = selection[0];
										else
											index = ds.getCount();
										
										this.grid.stopEditing();
										var p = this.buildInitial(
												gridColumns.cols, this.items);
										ds.insert(index, p);
										ds.commitChanges();
										this.grid.startEditing(index, 0);
									}.bind(this)
								},
								{
									text : ORYX.I18N.PropertyWindow.rem,
									icon : '../editor/images/delete.png',
									iconCls : "x-dummy",
									handler : function() {
										var ds = this.grid.getStore();
										var selection = this.grid
												.getSelectionModel()
												.getSelectedCell();
										if (selection == undefined) {
											return;
										}
										this.grid.getSelectionModel()
												.clearSelections();
										this.grid.stopEditing();
										var record = ds.getAt(selection[0]);
										ds.remove(record);
										ds.commitChanges();
									}.bind(this)
								},
								{
									icon : '../editor/images/up.png',
									iconCls : "x-dummy",
									handler : function() {
										var ds = this.grid.getStore();
										var selection = this.grid
												.getSelectionModel()
												.getSelectedCell();
										if (selection == undefined || selection[0]<1) {
											return;
										}
										this.grid.getSelectionModel().clearSelections();
										this.grid.stopEditing();
										var index = selection[0];
										var record = ds.getAt(index);
										ds.remove(record);
										ds.insert(index-1, record);
										ds.commitChanges();
										this.grid.getSelectionModel().select(index-1,0);
									}.bind(this)
								},
								{
									icon : '../editor/images/down.png',
									iconCls : "x-dummy",
									handler : function() {
										var ds = this.grid.getStore();
										var selection = this.grid
												.getSelectionModel()
												.getSelectedCell();
										if (selection == undefined || selection[0]>=ds.getCount()-1) {
											return;
										}
										this.grid.getSelectionModel().clearSelections();
										this.grid.stopEditing();
										var index = selection[0];
										var record = ds.getAt(index);
										ds.remove(record);
										ds.insert(index+1, record);
										ds.commitChanges();
										this.grid.getSelectionModel().select(index+1,0);
									}.bind(this)
								}]);

				this.grid = new Ext.grid.EditorGridPanel({
					store : ds,
					stripeRows : true,
					clicksToEdit : 1,
					autoScroll : true,
					stateId : "x-editor-complex-grid",
					anchor : "100% 100%",
					enableHdMenu : false, // Disable header menu
					selModel : new Ext.grid.CellSelectionModel(),
					tbar : toolbar
				});
				var cm = this.buildColumnModel(this.grid);
				this.grid.colModel = cm;

				// Basic Dialog
				this.dialog = new Ext.Window({
					autoCreate : true,
					layout : "anchor",
					title : ORYX.I18N.PropertyWindow.complex,
					height : 350,
					width : dialogWidth,
					modal : true,
					collapsible : false,
					fixedcenter : true,
					shadow : true,
					proxyDrag : true,
					keys : [ {
						key : 27,
						fn : function() {
							this.dialog.hide();
						}.bind(this)
					} ],
					items : [ this.grid ],
					bodyStyle : "background-color:#FFFFFF",
					buttons : [ {
						text : ORYX.I18N.PropertyWindow.ok,
						handler : function() {
							this.grid.stopEditing();
							// store dialog input
							this.data = this.buildValue();
							this.dialog.hide();
						}.bind(this)
					}, {
						text : ORYX.I18N.PropertyWindow.cancel,
						handler : function() {
							this.dialog.hide();
						}.bind(this)
					} ]
				});

				this.dialog.on(Ext.apply({}, this.dialogListeners, {
					scope : this
				}));

				this.dialog.show();

				this.grid.on('beforeedit', this.beforeEdit, this, true);
				this.grid.on('afteredit', this.afterEdit, this, true);

				this.grid.render();
			}
		});

		
Ext.form.FormPropertyListField = function(config, items, key, facade) {
	Ext.form.FormPropertyListField.superclass.constructor.call(this, config,
			items, key, facade);
};

Ext.extend(Ext.form.FormPropertyListField, Ext.form.rahandComplexListField, {
	context: null,
	getColumnEditor: function(item) {
		var colEditor = Ext.form.FormPropertyListField.superclass.getColumnEditor.call(this, item);
		if (item.id() == rahand.CONFIG.FORM_PROPERTIES_VALUES) {
			this.valuesConfig = { allowBlank: item.optional()};
			this.valuesItems = item.complexItems();
			var editor = new Ext.form.rahandComplexListField(this.valuesConfig, this.valuesItems, this.key, this.facade);
			editor.on('dialogClosed', this.closed, {scope:this, field: editor});
			colEditor.editor = editor;
		}
		return colEditor;
	},
	beforeEdit: function(option) {
		var col = option.column;
		var row = option.row;
		var editId = this.grid.getColumnModel().config[col].id;
		var cf = null;
		if (editId == rahand.CONFIG.FORM_PROPERTIES_VALUES) {
			var rowData = this.grid.getStore().getAt(row).data;
			if (rowData.formproperty_type == "table")
				cf = new Ext.form.TableRendererListField(this.valuesConfig, this.valuesItems, this.key, this.facade);
			else if (rowData.formproperty_type == "enum" ||
				rowData.formproperty_type == "dynamicEnum" ||
                rowData.formproperty_type == "string" ||
                rowData.formproperty_type == "groupField" ||
                rowData.formproperty_type == "object"
			)
				cf = new Ext.form.rahandComplexListField(this.valuesConfig, this.valuesItems, this.key, this.facade);

			if (cf) {
				cf.on('dialogClosed', this.closed, {scope:this, field: cf});
				cf.row = row;
			}
			else
				cf = new Ext.form.TextField();

			var valueEditor = new Ext.Editor(cf);
			this.grid.getColumnModel().setEditor(9, valueEditor);
			valueEditor.setSize(this.grid.getColumnModel().getColumnWidth(9), valueEditor.height);
		}
	},
	closed: function(data) {
		var row = this.field ? this.field.row : this.row; 
		if (data) {
			var store = this.scope.grid.getStore();
			store.getAt(row).data.formproperty_values = data;
			this.scope.afterEdit({
				grid:this.scope.grid, 
				record:this.scope.grid.getStore().getAt(row), 
				value: data
			});
		}
	}
	

});
		
		
Ext.form.UserComplexListField = function(config, items, key, facade) {
	Ext.form.UserComplexListField.superclass.constructor.call(this, config,
			items, key, facade);
};

Ext.extend(Ext.form.UserComplexListField, Ext.form.rahandComplexListField, {

					comboOptions : {
						pageSize: true,
						autoHeight : true,
						typeAhead : true,
						triggerAction : 'query',
						msgTarget : 'title',
						valueField : 'id',
						displayField : 'title',
						mode : 'remote'
					},
					changeDataAfterLoad: function(dataStore, records) {
						dataStore.removeAll();
						var recs = [];
						for(var i=0; i<records.length; i++) {
							var data = records[i].data;
							var variable = '';
							var exp = data.resourceassignmentexpr;
							if (data.resourceassignmentexpr.trim().startsWith("${") || data.resourceassignmentexpr.trim().startsWith("#{")) {
								variable = data.resourceassignmentexpr;
								exp = '';
							}
							var newData = {assignment_type: data.assignment_type, resourceassignmentexpr: exp, variablename: variable};						
							recs.push(new dataStore.recordType(newData));
						}
						if (records.length>0)
							dataStore.add(recs);
					},
					getDataStore : function(rowData) {
						var GROUP_STORE_NAME = "groupStore";
						var USER_STORE_NAME = "userStore";
						var storeName = (rowData.assignment_type == "candidateGroups" ? GROUP_STORE_NAME : USER_STORE_NAME);
						var responseReader = new Ext.data.JsonReader({
							root : 'items',
							totalProperty : 'totalCount',
							id : 'id'
						}, [ 'id', 'title' ]);
						if (storeName == USER_STORE_NAME) {
							var userStore = new Ext.data.Store({
								autoLoad : false,
								pageSize: 10,
								storeId : USER_STORE_NAME,
								proxy : new Ext.data.HttpProxy({
									url : rahand.CONFIG.USER_SERVICE_PATH,
									method : 'GET',
								}),
								reader : responseReader
							});
							return userStore;
						} else {
							var groupStore = new Ext.data.Store({
								autoLoad : false,
								pageSize : 10,
								storeId : GROUP_STORE_NAME,
								proxy : new Ext.data.HttpProxy({
									url : rahand.CONFIG.GROUP_SERVICE_PATH,
									method : 'GET',
								}),
								reader : responseReader
							});
							return groupStore;
						}
					},

					getComboEditor : function(isSingleSelect) {
						if (isSingleSelect)
							return new Ext.form.ComboBox(this.comboOptions);
						else {
							return new Ext.ux.form.SuperBoxSelect(
									this.comboOptions);
						}
					},

					getColumnEditor : function(item) {
						var colEditor = Ext.form.UserComplexListField.superclass.getColumnEditor
								.call(this, item);
						if (colEditor.id == "assignment_type") {
							var that = this;
							colEditor.editor
									.on(
											'change',
											function(context, newValue,
													oldValue) {
												if (oldValue != newValue) {
													var selection = that.grid.selModel.selection;
													selection.record
															.set(
																	'resourceassignmentexpr',
																	'');
												}
											});
						} else if (colEditor.id == "resourceassignmentexpr") {
							this.comboOptions.width = item.width;
							colEditor.editor = this.getComboEditor(true);
						}
						return colEditor;
					},

					beforeEdit : function(option) {
						var col = this.grid.colModel
								.findColumnIndex('resourceassignmentexpr');
						if (option.column == col) {
							var data = this.grid.store.getAt(option.row).data;
							
							// do nothing if the first combo isn't selected yet!
							if (data.assignment_type == ""){
								return false;
							}

							var isAssignee = (data.assignment_type == "assignee");
							var ctrl = this.getComboEditor(isAssignee);
							 ctrl.minChars = 2;
							ctrl.store = this.getDataStore(data);

							var newEditor = new Ext.grid.GridEditor(ctrl);
							this.grid.getColumnModel()
									.setEditor(col, newEditor);
							newEditor.setSize(option.grid.getColumnModel()
									.getColumnWidth(col), newEditor.height);
							newEditor.render(this.grid);
							newEditor.setValue(data.resourceassignmentexpr);
						}
						Ext.form.UserComplexListField.superclass.beforeEdit
								.call(this, option);
					},

					buildValue: function() {
						var ds = this.grid.getStore();
						ds.commitChanges();
						if (ds.getCount() == 0)
							return "";
						
						var recordList = [];
						for (var i=0; i < ds.getCount(); i++) {
							var data = ds.getAt(i).data;
							var exp = data.resourceassignmentexpr;
							if (data.variablename)
								exp = data.variablename;
							var item = {assignment_type: data.assignment_type, resourceassignmentexpr: exp};
							recordList.push(item);
						}
						var result = {totalCount: recordList.length, items: recordList};
						return Object.toJSON(result);					
					},
					buildGridColumns : function(items) {
						var dialogWidth = 0;
						var columns = [];
						for ( var i = 0; i < this.items.length; i++) {
							var id = this.items[i].id();
							var width = this.items[i].width();
							var type = this.items[i].type();

							if (type == ORYX.CONFIG.TYPE_CHOICE
									|| type == ORYX.CONFIG.TYPE_COMPLEX
									|| type == rahand.CONFIG.TYPE_SERVICE) {
								type = ORYX.CONFIG.TYPE_STRING;
							}

							dialogWidth += width;
							columns[i] = {
								name : id,
								type : type
							};
						}
						return {
							cols : columns,
							width : dialogWidth
						};
					}

				});



Ext.form.TableRendererListField = function(config, items, key, facade) {
	Ext.form.TableRendererListField.superclass.constructor.call(this,
			config, items, key, facade);
};
Ext.extend(Ext.form.TableRendererListField, Ext.form.rahandComplexListField, {
	
	columnGrid: null,
	propertyGrid: null,
	columnGridRecordType : {name: '', mandatory: false, index: '', type: '', header: '', readonly: false, extendedValues: ''},
	columnGridColModel : [{id : 'name', type: 'string', header : 'Name', dataIndex : 'name', resizable : true, width : 100},
		                  {id : 'mandatory', type: 'boolean', header : 'Required', dataIndex : 'mandatory', resizable : true, width : 100}, 
		                  {id : 'index', type: 'string', header : 'Index', dataIndex : 'index', resizable : true, width : 40 }, 
		                  {id : 'type', type: 'list', header: 'Type', dataIndex : 'type', resizable: true, width: 90, items: ['string','date','long','boolean','double','user','role','entitlement','branch', 'currency', 'loanType', 'description', 'money', 'password', 'enum', 'dynamicEnum', 'file', 'duration', 'table',
						  'amountRate', 'stringFilter', 'dateRange', 'loanMajor', 'loanStatus', 'acceptReference','cbMajorType',
						  'loanGetMethod', 'loanPayMethod', 'fileNeed', 'iSICMajorType', 'loanClass', 'gLDoc', 'headBranch','officeTemplate','city', 'deposit', 'reason', 'loanNumber', 'financeID', 'otherBankBranch', 'economicType', 'customer', 'singleBranch', 
						  'JSonResult','payGet', 'LoanCreditLine', 'LoanReception', 'LoanPortfolioLicense','PortfolioType', 'ProductsOfProjectType','CbSubjectType','MaterialOfProjectType', 'ConsultantType','LoanMeasurementType', 'MachineryInfoType',
						  'IndustrialTownType', 'collateralTypeGroupDto','collateralTypeDto', 'collateralEntitySimpleDto','articleType','command','nationality','depositType','print','GoodsType',
						  'documentEntityType','documentEntity','LoanAgreement','filter','RepresentativeType','BussinesType','IndusrtyType','bank','Religion','DepositSign','userBranch','Stakeholder','DateTime','groupField','checkListBox','image','longNN','doubleNN','moneyNN']},
		                  {id : 'header', type: 'string', header: 'Header', dataIndex : 'header', resizable: true, width: 90},
		                  {id : 'readonly', type: 'boolean', header : 'ReadOnly', dataIndex : 'readonly', resizable : true, width : 80},
		                  {id : 'extendedValues', type: 'complex', header : 'Values', dataIndex : 'extendedValues', resizable : true, width : 100}],
	
	onTriggerClick: function() {
		var data = this.data;
		if (data === undefined) {
			data = {};
		}else {
			var tmp = JSON.parse(data);
			data = JSON.parse(tmp.items[0].formproperty_values_name)
		}
		this.columnGrid = this.buildColumnGrid(data);
		this.propertyGrid = this.buildPropertyGrid(data);
		
		this.dialog = new Ext.Window({
			autoCreate : true,
			layout : "anchor",
			title : ORYX.I18N.PropertyWindow.complex,
			title : ORYX.I18N.PropertyWindow.complex,
			height : 500,
			width : 622,
			modal : true,
			collapsible : false,
			fixedcenter : true,
			shadow : true,
			proxyDrag : true,
			keys : [ {
				key : 27,
				fn : function() {
					this.dialog.hide();
				}.bind(this)
			} ],
			items : [ 
			{
				title : 'Column Properties',
				height: 200,
				anchor : '100%'
			},
			{
				title : 'Grid Properties',
				height: 300,
				anchor : '100%'
			}],
			bodyStyle : "background-color:#FFFFFF",
			buttons : [ {
				text : ORYX.I18N.PropertyWindow.ok,
				handler : function() {
					this.data = this.buildValue();
					this.dialog.hide();
				}.bind(this)
			}, {
				text : ORYX.I18N.PropertyWindow.cancel,
				handler : function() {
					this.dialog.hide();
				}.bind(this)
			} ]
		});

		this.dialog.on(Ext.apply({}, this.listeners, {
			scope : this
		}));

		this.dialog.items.items[0].insert(0, this.columnGrid);
		this.dialog.items.items[1].insert(0, this.propertyGrid);
		this.dialog.show();
		this.columnGrid.render();
		this.propertyGrid.render();
	},
	listeners : {
		show : function() { // retain focus styling
			this.onFocus();
			this.facade.registerOnEvent(ORYX.CONFIG.EVENT_KEYDOWN, this.keydownHandler.bind(this));
			this.facade.disableEvent(ORYX.CONFIG.EVENT_KEYDOWN);
			return;
		},
		hide : function() {
			var dl = this.listeners;
			this.dialog.un("show", dl.show, this);
			this.dialog.un("hide", dl.hide, this);
			this.dialog.destroy(true);
			this.columnGrid.destroy(true);
			this.propertyGrid.destroy(true);
			delete this.columnGrid;
			delete this.propertyGrid;
			delete this.dialog;
			this.facade.unregisterOnEvent(ORYX.CONFIG.EVENT_KEYDOWN, this.keydownHandler.bind(this));
			this.facade.enableEvent(ORYX.CONFIG.EVENT_KEYDOWN);

			this.fireEvent('dialogClosed', this.data);
			Ext.form.TableRendererListField.superclass.setValue.call(this, this.data);
		}
	},
	buildValue: function() {
		var result = {columns:[]};
		this.columnGrid.store.data.each(function(value, index) {
			var newItem = {name: value.data.name,
						   mandatory: value.data.mandatory,
						   index: value.data.index,
						   type: value.data.type,
						   header: value.data.header,
						   readonly: value.data.readonly,
						   extendedValues: value.data.extendedValues};
			result.columns.push(newItem);
		});
		this.propertyGrid.store.data.each(function(value, index) {
			result[value.data.name] = value.data.value;
		});
		
		var strResult = Object.toJSON(result).toString();
		var ret = {totalCount: 1, items:[{formproperty_values_id:"TABLESTRUCT", formproperty_values_name : strResult}]};
		return Object.toJSON(ret);
	},
	buildColumnGrid: function(data) {
		var config = {};
		config.colModel = this.columnGridColModel;
		
		var toolbar = new Ext.Toolbar([{
	   							text : ORYX.I18N.PropertyWindow.add,
	   							icon : '../editor/images/add.png',
	   							iconCls : "x-dummy",
	   							handler : function() {
	   								this.columnGrid.stopEditing();
	  								var emptyRow = {name: '', mandatory: false, index: '', type: '', header: '', readonly: false, extendedValues: ''};
									var newRec = new this.columnGrid.store.recordType(emptyRow);
	  								this.columnGrid.store.add(newRec);
	  								var recCount = this.columnGrid.store.getCount();
	  								this.columnGrid.startEditing(recCount-1, 0);
	   							}.bind(this)
	   						},
	   						{
	   							text : ORYX.I18N.PropertyWindow.rem,
	   							icon : '../editor/images/delete.png',
	   							iconCls : "x-dummy",
	   							handler : function() {
	   								var ds = this.columnGrid.getStore();
	   								var selection = this.columnGrid.getSelectionModel().getSelectedCell();
	   								if (selection == undefined) {
	   									return;
	   								}
	   								this.columnGrid.getSelectionModel().clearSelections();
	   								this.columnGrid.stopEditing();
	   								var record = ds.getAt(selection[0]);
	   								ds.remove(record);
	   								ds.commitChanges();
	   							}.bind(this)
	   						} ]);
      				
		this.columnGridColModel.each(function(value, index) {
			value.editor = new Ext.form.TextField({ allowBlank : false, width : value.width});
		});
		var gridOptions = {
				stripeRows : true,
				clicksToEdit : 1,
				stateId : "x-editor-complex-grid",
				anchor : "100%",
				height: 200,
				enableHdMenu : false, // Disable header menu
				selModel : new Ext.grid.CellSelectionModel(),
				colModel : new Ext.grid.ColumnModel(config.colModel),
				tbar: toolbar
			};
		var grid = new Ext.grid.EditorGridPanel(gridOptions);

		var ds = new Ext.data.Store(
				{
					proxy : new Ext.data.MemoryProxy({}),
					reader : new Ext.data.JsonReader({
						root : 'items',
						totalProperty : 'totalCount'
					}, [{name:'name', type: 'string'},
					    {name:'mandatory', type: 'string'},
					    {name:'index', type: 'string'},
					    {name:'type', type: 'string'},
					    {name:'header', type: 'string'},
					    {name:'readonly', type: 'string'},
					    {name:'extendedValues', type: 'string'}
					])
				});
		ds.load();
		grid.store = ds;
		grid.on('beforeedit', this.beforeEditColumnGrid, this, true);
		
		var that = this;
		if (data.columns) {
			data.columns.each(function(value, index) {
				var newRec = new grid.store.recordType(value);
				grid.store.add(newRec);
			});
		}
		
		return grid;
	},
	getEditorCtrl: function(colModel) {
		if (colModel.type == "boolean")
			return new Ext.form.Checkbox({width : colModel.width});
		else if (colModel.type == "string")
			return new Ext.form.TextField({ allowBlank : false, width : colModel.width});
		else if (colModel.type == "list") {
			var select = ORYX.Editor.graft(
						"http://www.w3.org/1999/xhtml", null, [ 'select', {
							style : 'display:none'
						} ]);
			var optionTmpl = new Ext.Template(
					'<option value="{value}">{value}</option>');
			colModel.items.each(function(value) {
				optionTmpl.append(select, {
					value : value
				});
			});

			editor = new Ext.form.ComboBox({
				typeAhead : true,
				triggerAction : 'all',
				transform : select,
				lazyRender : true,
				msgTarget : 'title',
				width : colModel.width
			});
			return editor;
		}
		else if (colModel.type == "complex") {
			cf = new Ext.form.rahandComplexListField(this.config, this.items, this.key, this.facade);
			cf.on('dialogClosed', this.closed, {scope:this, field: cf});
			return cf;
		}
	},
	beforeEditColumnGrid: function(option) {
		var currentColumn = this.columnGridColModel[option.column];
		var ctrl = this.getEditorCtrl(currentColumn);
		ctrl.row = option.row;
		var newEditor = new Ext.grid.GridEditor(ctrl);
		option.grid.getColumnModel().setEditor(option.column, newEditor);
		newEditor.setSize(option.grid.getColumnModel().getColumnWidth(option.column), newEditor.height);
		newEditor.render(option.grid);	
	},
	beforeEditPropertyGrid: function(option) {
		if (option.column == 1) {
			var attrName = option.grid.store.getAt(option.row).data.name;
			var editor;
			var options = {width: 450, type: 'boolean'};
			if (attrName == "selectType") {
				options.items = ['None', 'Multi', 'Single'];
				options.type = "list";
				editor = this.getEditorCtrl(options);
			}
			else if (attrName == "onlySelectedRowReturn" || attrName == "rowAddable" || attrName == "rowRemovable" || attrName == "rowEditable")
				editor = this.getEditorCtrl(options);
			else
				editor = new Ext.form.TextField({ width : 450});

			var newEditor = new Ext.grid.GridEditor(editor);
			option.grid.getColumnModel().setEditor(option.column, newEditor);
			newEditor.setSize(option.grid.getColumnModel().getColumnWidth(option.column), newEditor.height);
			newEditor.render(option.grid);
		}
	},
	buildPropertyGrid: function(data) {
		var config = {};
		config.colModel = [{id : 'name', header : 'Name', dataIndex : 'name', resizable : true, width : 150},
		                   {id : 'value', header : 'Value', dataIndex : 'value', resizable : true, width : 450, editor: new Ext.form.TextField({ width : 450})}];
		config.gridProperty = [{id: 'selectType', type: 'string', defaultValue: 'Single'},
							   {id: 'onlySelectedRowReturn', type: 'boolean', defaultValue: false},
							   {id: 'rowAddable', type: 'boolean', defaultValue: false},
			                   {id: 'rowEditable', type: 'boolean', defaultValue: false},
		                       {id: 'rowRemovable', type: 'boolean', defaultValue: false},
		                       {id: 'maxSelectableRow', type: 'string'},
		                       {id: 'minSelectableRow', type: 'string'},
		                       {id: 'maxRow', type: 'string'},
		                       {id: 'minRow', type: 'string'}];
		
		var gridOptions = {
				stripeRows : true,
				clicksToEdit : 1,
				stateId : "x-editor-complex-grid",
				anchor : "100%",
				height: 300,
				enableHdMenu : false, // Disable header menu
				selModel : new Ext.grid.CellSelectionModel(),
				colModel : new Ext.grid.ColumnModel(config.colModel)
			};
		var grid = new Ext.grid.EditorGridPanel(gridOptions);
		var ds = new Ext.data.Store(
				{
					proxy : new Ext.data.MemoryProxy({}),
					reader : new Ext.data.JsonReader({
						root : 'items',
						totalProperty : 'totalCount'
					}, [{name:'name', type: 'string'},
					    {name:'value', type: 'string'}])
				});
		ds.load();
		grid.store = ds;
		grid.on('beforeedit', this.beforeEditPropertyGrid, this, true);
		
		config.gridProperty.each(function(value, index) {
			var itemData = {name:value.id, value: ''};
			if (data.hasOwnProperty(itemData.name))
				itemData.value = data[itemData.name];
			else if (value.hasOwnProperty("defaultValue"))
				itemData.value = value.defaultValue;
			var newRec = new grid.store.recordType(itemData);
			grid.store.add(newRec);
		});
		
		return grid;
	},
	
	closed: function(data) {
		var row = this.field ? this.field.row : this.row; 
		if (data) {
			var store = this.scope.columnGrid.getStore();
			store.getAt(row).data.extendedValues = data;
			this.scope.afterEdit({
				grid: this.scope.columnGrid, 
				record: store.getAt(row), 
				value: data
			});
		}
	}
	
});

Ext.form.WebServiceComplexListField = function(config, items, key, facade) {
	Ext.form.WebServiceComplexListField.superclass.constructor.call(this,
			config, items, key, facade);
};

Ext.extend(Ext.form.WebServiceComplexListField, Ext.form.rahandComplexListField, {

			EMPTY_STORE: {items:[], totalCount:0},		
			comboOptions : {
				autoHeight : true,
				typeAhead : true,
				triggerAction : 'all',
				msgTarget : 'title',
				valueField : 'id',
				displayField : 'title',
				mode : 'local'
			},
			outputParamColModel: [ {
				id : 'name',
				header: 'Variable',
				dataIndex: 'name',
				resizable: true,
				width: 200
			},	{
				id : 'value',
				header : 'Output Expression',
				dataIndex : 'value',
				resizable : true,
				width: 200
			} ],
			outputRecordType: [{name:'name', type:'string'},{name:'value', type:'string'}],
			inputGrid: null,
			outputGrid: null,
			serviceCombo: null,
			methodCombo: null,
			errorTextBox: null,
			
			getWebServiceNameStore : function() {
				var storeName = 'webServiceNameStore';
				if (!Ext.StoreMgr.containsKey(storeName)) {
					var responseReader = new Ext.data.JsonReader({
						root : 'items',
						totalProperty : 'totalCount',
						id : 'id'
					}, [ 'id', 'title' ]);
					var userStore = new Ext.data.Store({
						autoLoad : false,
						proxy : new Ext.data.HttpProxy({
							url : rahand.CONFIG.WEBSERVICENAME_SERVICE_PATH,
							method : 'GET',
						}),
						reader : responseReader
					});
					Ext.StoreMgr.add(storeName, userStore);
				}
				return Ext.StoreMgr.lookup(storeName);
			},
			getMethodNamesStore: function() {
				return new Ext.data.Store(
						{
							proxy : new Ext.data.HttpProxy({
								url : rahand.CONFIG.WEBSERVICEMETHOD_SERVICE_PATH,
								method : 'GET'
							}),
							reader : new Ext.data.JsonReader({
								root : 'items',
								totalProperty : 'totalCount'
							}, ['id', 'title'])
						});
			},
			getWebServiceInfoPanel: function(data) {
				
				var serviceCombo = new Ext.form.ComboBox(this.comboOptions);
				serviceCombo.fieldLabel = 'Webservice name';
				serviceCombo.store = this.getWebServiceNameStore();
				serviceCombo.id = "wsNameFld";

				var methodCombo = new Ext.form.ComboBox(this.comboOptions);
				methodCombo.fieldLabel = 'Method name';
				methodCombo.store = this.getMethodNamesStore();
				methodCombo.id = 'wsMethodFld';

				var that = this;
				
				serviceCombo.store.load({callback: function() {
					if (data.service)
						that.serviceCombo.setValue(data.service.serviceId);
				}});
			
				if (data.method) {
					if (methodCombo.store.getCount() == 0) {
					    methodCombo.store.baseParams.serviceId = data.service.serviceId;
						methodCombo.store.load({callback: function() {
							that.methodCombo.setValue(data.method.methodId);
						}
						});
					}
				}
				
				
				serviceCombo.on('change', function(context, newValue, oldValue) {
					if (newValue != oldValue) {
						that.methodCombo.store.baseParams.serviceId = newValue;
						that.methodCombo.store.load();
						that.inputGrid.clearGrid();
						that.clearGridData(that.outputGrid);
					}
				});
				
				methodCombo.on('change', function(context, newValue, oldValue){
					if (newValue != oldValue) 
						that.inputGrid.loadByParameters(serviceCombo.getValue(), newValue);
				});
				
				this.serviceCombo = serviceCombo;
				this.methodCombo = methodCombo;
				
				return new Ext.form.FormPanel({
					title : 'Webservice Information',
					anchor : '100%',
					labelWidth : 150,
					bodyStyle : 'padding: 10px',
					items : [ serviceCombo, methodCombo ]
				});
			},
			getErrorPanel: function(data) {
				var errorTextBox = new Ext.form.TextField();
				errorTextBox.fieldLabel = 'Error variable name';
				errorTextBox.id = 'txtError';
				if (data.error)
					errorTextBox.setValue(data.error);
				this.errorTextBox = errorTextBox;
				return new Ext.form.FormPanel({
					title : 'Error',
					anchor : '100%',
					labelWidth : 150,
					bodyStyle : 'padding: 10px',
					items : [ errorTextBox ]
				});
			},
			
			clearGridData: function(grid) {
				grid.store.loadData(this.EMPTY_STORE, false);
			},
			beforeOutputEdit : function(option) {
				var ctrl = new Ext.form.TextField({ allowBlank : false, width : 200 });
				var newEditor = new Ext.grid.GridEditor(ctrl);
				option.grid.getColumnModel().setEditor(option.column, newEditor);
				newEditor.setSize(option.grid.getColumnModel().getColumnWidth(option.column), newEditor.height);
				newEditor.render(option.grid);
			},

			buildOutputGrid: function(data) {
				var that = this;
				this.outputParamColModel.each(function(value, index) {
					value.editor = new Ext.form.TextField({ allowBlank : false, width : 200 });
				});
				var outputToolbar = new Ext.Toolbar([
 						{
 							text : ORYX.I18N.PropertyWindow.add,
 							icon : '../editor/images/add.png',
 							iconCls : "x-dummy",
 							handler : function() {
 								that.outputGrid.stopEditing();
								var newRec = new grid.store.recordType({name:'', value:''});
								that.outputGrid.store.add(newRec);
								var recCount = that.outputGrid.store.getCount();
 								that.outputGrid.startEditing(recCount-1, 0);
 							}.bind(this)
 						},
 						{
 							text : ORYX.I18N.PropertyWindow.rem,
 							icon : '../editor/images/delete.png',
 							iconCls : "x-dummy",
 							handler : function() {
 								var ds = that.outputGrid.getStore();
 								var selection = that.outputGrid.getSelectionModel().getSelectedCell();
 								if (selection == undefined) {
 									return;
 								}
 								that.outputGrid.getSelectionModel().clearSelections();
 								that.outputGrid.stopEditing();
 								var record = ds.getAt(selection[0]);
 								ds.remove(record);
 								ds.commitChanges();
 							}.bind(this)
 						} ]
 				);
				var gridOptions = {
					stripeRows : true,
					clicksToEdit : 1,
					stateId : "x-editor-complex-grid",
					anchor : "100%",
					height: 200,
					enableHdMenu : false, // Disable header menu
					selModel : new Ext.grid.CellSelectionModel(),
					colModel : new Ext.grid.ColumnModel(this.outputParamColModel),
					tbar: outputToolbar
				};
				
				var grid = new Ext.grid.EditorGridPanel(gridOptions);
				var ds = new Ext.data.Store(
						{
							proxy : new Ext.data.MemoryProxy({}),
							reader : new Ext.data.JsonReader({
								root : 'items',
								totalProperty : 'totalCount'
							}, this.outputRecordType)
						});
				ds.load();
				grid.store = ds;
				
				grid.on('beforeedit', this.beforeOutputEdit, this, true);
				
				var that = this;
				if (data.output) {
					if (data.output.items) {
						data.output.items.each(function(value, index) {
							var newRec = new grid.store.recordType(value);
							grid.store.add(newRec);
						});
					}
				}
				
				return grid;
			},
			buildInputGrid : function(data) {
				var config = {};
				config.colModel = [{id : 'name', header : 'Parameter name', dataIndex : 'name', resizable : true, width : 200},
								{id : 'variable', header : 'Variable', dataIndex : 'variable', resizable : true, width : 100}, 
								{id : 'value', header : 'Value', dataIndex : 'value', resizable : true, width : 200 }, 
								{id : 'type', dataIndex : 'type', hidden: true} ];
				config.width = 522;
				config.enableEditorIndexes = [{index:1, width:100},{index:2, width:200}];
				
				var gridData = data;
				if (data.input)
					gridData = data.input;
				var paramGrid = new rahand.COMPONENT.ParameterGrid(config, gridData);
				paramGrid.build();
				return paramGrid;
			},
			buildValue: function() {
				var result = {service: null, method: null, input:null, output:null};

				var serviceId = this.serviceCombo.getValue();
				var methodId = this.methodCombo.getValue();

				if (serviceId && methodId) {
					var serviceNameIndex = this.serviceCombo.store.find('id', serviceId); 
					var methodNameIndex = this.methodCombo.store.find('id', methodId);
					
					var serviceName = this.serviceCombo.store.getAt(serviceNameIndex).data.title;
					var methodName = this.methodCombo.store.getAt(methodNameIndex).data.title;
								
					result.service = {serviceId: serviceId, serviceName: serviceName};
					result.method = {methodId: methodId, methodName: methodName};
					result.input = this.inputGrid.buildValue();
					result.output = this.buildOutputGridValue();
					result.error = this.errorTextBox.getValue();
					
					var finalResult = {items: [], totalCount:1};
					var item = {servicetask_field_name: "jsonMappingExpression", servicetask_field_value: "", servicetask_field_expression: Object.toJSON(result)};
					finalResult.items.push(item);
					return Object.toJSON(finalResult);
				}
				return "";
			},
			buildOutputGridValue: function() {
				var result = {items:[], totalCount:0};
				this.outputGrid.getStore().data.items.each(function(value, index) {
					result.items.push(value.data);
				});
				result.totalCount = result.items.length;
				return result;
			},
			onTriggerClick : function() {

				var data = {};
				if (this.data && this.data.length > 0) {
					var result = this.data.evalJSON();
					data = result.items[0].servicetask_field_expression.evalJSON();
				}

				this.inputGrid = this.buildInputGrid(data);
				this.outputGrid = this.buildOutputGrid(data);
				
			
				this.dialog = new Ext.Window({
					autoCreate : true,
					layout : "anchor",
					title : ORYX.I18N.PropertyWindow.complex,
					height : 680,
					width : 522,
					modal : true,
					collapsible : false,
					fixedcenter : true,
					shadow : true,
					proxyDrag : true,
					keys : [ {
						key : 27,
						fn : function() {
							this.dialog.hide();
						}.bind(this)
					} ],
					items : [ this.getWebServiceInfoPanel(data), {
						title : 'Input Parameters',
						height: 200,
						anchor : '100%'
					}, {
						title : 'Output Parameters',
						height: 230,
						anchor : '100%'
					}, this.getErrorPanel(data) ],
					bodyStyle : "background-color:#FFFFFF",
					buttons : [ {
						text : ORYX.I18N.PropertyWindow.ok,
						handler : function() {
							this.data = this.buildValue();
							this.dialog.hide();
						}.bind(this)
					}, {
						text : ORYX.I18N.PropertyWindow.cancel,
						handler : function() {
							this.dialog.hide();
						}.bind(this)
					} ]
				});

				this.dialog.on(Ext.apply({}, this.dialogListeners, {
					scope : this
				}));

				this.dialog.items.items[1].insert(0, this.inputGrid.getGrid());
				this.dialog.items.items[2].insert(0, this.outputGrid);
				this.dialog.show();
				this.inputGrid.getGrid().render();
				this.outputGrid.render();
			},
			dialogListeners : {
				show : function() { // retain focus styling
					this.onFocus();
					this.facade.registerOnEvent(ORYX.CONFIG.EVENT_KEYDOWN, this.keydownHandler.bind(this));
					this.facade.disableEvent(ORYX.CONFIG.EVENT_KEYDOWN);
					return;
				},
				hide : function() {
					var dl = this.dialogListeners;
					this.dialog.un("show", dl.show, this);
					this.dialog.un("hide", dl.hide, this);
					this.dialog.destroy(true);
					this.inputGrid.destroy(true);
					this.outputGrid.destroy(true);
					delete this.inputGrid;
					delete this.outputGrid;
					delete this.dialog;
					delete this.serviceCombo;
					delete this.methodCombo;
					this.facade.unregisterOnEvent(ORYX.CONFIG.EVENT_KEYDOWN, this.keydownHandler.bind(this));
					this.facade.enableEvent(ORYX.CONFIG.EVENT_KEYDOWN);

					this.fireEvent('dialogClosed', this.data);
					Ext.form.WebServiceComplexListField.superclass.setValue.call(this, this.data);
				}
			},
		});